"use client";
import { use, useEffect, useState } from "react";
import QRCode from "qrcode";
import Image from "next/image";
import Link from "next/link";
import styles from "../../../attendance/attendance.module.css";

export default function Projection({ params }: PageProps<"/prezenta/[id]/proiectie">) {
  const { id } = use(params);
  const [frame, setFrame] = useState<{ code: string; src: string; seconds: number }>();
  const [message, setMessage] = useState("Se încarcă…");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const signal = controller.signal;
    async function rotate() {
      try {
        const started = performance.now();
        const result = await fetch("/api/attendance/" + id + "/code", { signal });
        if (result.status === 410) {
          setFrame(undefined);
          setMessage("Sesiune închisă");
          return;
        }
        if (!result.ok) throw new Error();
        const { code, remaining } = await result.json();
        const src = await QRCode.toDataURL(id + ":" + code, { width: 640 });
        function tick() {
          if (signal.aborted) return;
          const left = remaining - (performance.now() - started);
          if (left <= 0) {
            setFrame(undefined);
            setMessage("Se actualizează…");
            timer = setTimeout(rotate, 50);
            return;
          }
          setFrame({ code, src, seconds: Math.ceil(left / 1000) });
          timer = setTimeout(tick, Math.min(250, left));
        }
        tick();
      } catch {
        if (signal.aborted) return;
        setFrame(undefined);
        setMessage("Conexiune indisponibilă. Se reîncearcă…");
        timer = setTimeout(rotate, 2000);
      }
    }
    void rotate();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id]);
  return (
    <main className={styles.page} lang="ro">
      <div className={styles.project}>
        {frame ? (
          <>
            <Image unoptimized width={640} height={640} src={frame.src} alt="Cod QR" />
            <output>{frame.code}</output>
            <p>Actualizare în {frame.seconds} s</p>
          </>
        ) : (
          <p>{message}</p>
        )}
        <Link href={"/prezenta/" + id}>Înapoi la sesiune</Link>
      </div>
    </main>
  );
}

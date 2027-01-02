"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { localCode, rotation, sessionTime } from "./local-code";
import { SyncStatus } from "./sync-status";
import { closeLocal, prepareActive, readLabs, type Lab } from "./local-store";
import styles from "./attendance.module.css";

type Frame = { code: string; src: string; seconds: number };

export function Projection({ id, offline = false }: { id: string; offline?: boolean }) {
  const [frame, setFrame] = useState<Frame>();
  const [message, setMessage] = useState("Se încarcă…");
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    let lab: Lab | undefined;
    let origin = 0;
    let base = 0;

    function stop(text: string) {
      setFrame(undefined);
      setMessage(text);
    }

    async function rotate() {
      if (signal.aborted) return;
      let started = performance.now();
      try {
        if (!lab) {
          lab = (await readLabs().catch(() => [])).find(item => item.session === id);
          if (!lab && !offline) lab = await prepareActive(id, signal).catch(() => undefined);
          if (lab) {
            const now = sessionTime(lab, Date.now());
            if (now === null) return stop("Ceasul dispozitivului s-a schimbat. Reconectează-te la internet.");
            base = now;
            origin = performance.now();
          }
        }
        if (signal.aborted) return;
        if (lab?.closedAt || closing) return stop("Sesiune închisă");
        let code: string;
        let remaining: number;
        started = performance.now();
        if (lab?.online || (!lab && !offline)) {
          const result = await fetch("/api/attendance/" + id + "/code", { signal }).catch(() => null);
          if (signal.aborted) return;
          if (result?.status === 410) {
            stop("Sesiune închisă");
            await closeLocal(id, undefined, true);
            return;
          }
          if (result && !result.ok) return stop("Sesiune indisponibilă");
          if (result) {
            ({ code, remaining } = await result.json());
          } else {
            if (!lab) throw new Error("Missing session");
            started = performance.now();
            ({ code, remaining } = await fromDevice(lab));
          }
        } else {
          if (!lab) return stop("Sesiune indisponibilă");
          ({ code, remaining } = await fromDevice(lab));
        }
        if (signal.aborted) return;
        if (remaining <= 0) {
          stop("Sesiune închisă");
          await closeLocal(id, lab?.expiresAt);
          return;
        }
        const src = await QRCode.toDataURL(id + ":" + code, { width: 640 });
        function tick() {
          if (signal.aborted) return;
          const left = remaining - (performance.now() - started);
          if (left <= 0) {
            stop("Se actualizează…");
            timer = setTimeout(rotate, 0);
            return;
          }
          setFrame({ code, src, seconds: Math.ceil(left / 1000) });
          timer = setTimeout(tick, Math.min(250, left));
        }
        tick();
      } catch {
        if (signal.aborted) return;
        stop("Conexiune indisponibilă. Se reîncearcă…");
        timer = setTimeout(rotate, 2000);
      }
    }

    async function fromDevice(session: Lab) {
      const current = (await readLabs()).find(item => item.session === id);
      if (!current || current.closedAt || !session.expiresAt) return { code: "", remaining: 0 };
      const time = base + performance.now() - origin;
      const remaining = Math.min(rotation - (time % rotation), session.expiresAt - time);
      return { code: await localCode(session.key, time), remaining };
    }

    void rotate();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, offline, closing]);

  return (
    <main className={styles.project} lang="ro">
      {offline && <SyncStatus />}
      {frame ? (
        <>
          <Image unoptimized width={640} height={640} src={frame.src} alt="Cod QR" />
          <output>{frame.code}</output>
          <p>Actualizare în {frame.seconds} s</p>
          {offline && <button onClick={async () => {
            try {
              await closeLocal(id, undefined, true);
              setClosing(true);
            } catch {
              setMessage("Închiderea nu a putut fi salvată. Încearcă din nou.");
            }
          }}>Închide sesiunea</button>}
        </>
      ) : <p>{message}</p>}
      <a href={offline ? "/orar" : "/prezenta/" + id}>{offline ? "Înapoi la orar" : "Înapoi la sesiune"}</a>
    </main>
  );
}

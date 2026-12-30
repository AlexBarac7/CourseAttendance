"use client";
import { useEffect, useRef, useState, Suspense } from "react";
import { ScanQrCode } from "lucide-react";
import { Button } from "../components/ui/button";
import ui from "../components/ui/ui.module.css";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import styles from "../attendance/attendance.module.css";

function SessionScanner() {
  const id = useSearchParams().get("session");
  return <Scanner key={id} id={id} />;
}

function Scanner({ id }: { id: string | null }) {
  const [simulateLocation, setSimulateLocation] = useState(false);
  const consent = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return;
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) return;
    // Optional synthetic evidence must never delay submission of a rotating code.
    void fetch("/api/attendance/" + id.toLowerCase() + "/check-in", { cache: "no-store" })
      .then((response) => setSimulateLocation(response.ok && response.headers.get("X-Synthetic-Location") === "1"))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!scanning) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let stream: MediaStream | undefined;
    const player = video.current!;
    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      player.srcObject = null;
    }
    async function start() {
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        if (stopped) {
          camera.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = camera;
        player.srcObject = stream;
        await player.play();
        const { default: decode } = await import("jsqr");
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        function read() {
          if (stopped) return;
          const w = (canvas.width = 640);
          const h = (canvas.height = Math.round((w * player.videoHeight) / player.videoWidth));
          if (h > 0 && Number.isFinite(h)) {
            ctx.drawImage(player, 0, 0, w, h);
            const qr = decode(ctx.getImageData(0, 0, w, h).data, w, h);
            if (qr) {
              stop();
              setScanning(false);
              const [target, code, ...extra] = qr.data.split(":");
              if (target !== id || !/^\d{6}$/.test(code) || extra.length)
                setMessage("Codul nu aparține acestei sesiuni.");
              else void send(id, code);
              return;
            }
          }
          timer = setTimeout(read, 180);
        }
        read();
      } catch {
        if (stopped) return;
        stop();
        setScanning(false);
        setMessage("Camera nu este disponibilă. Introdu codul manual.");
      }
    }
    void start();
    return stop;
  }, [scanning, id]);

  async function send(session: string, code: string) {
    setPending(true);
    try {
      const response = await fetch("/api/attendance/" + session.toLowerCase() + "/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, attemptId: crypto.randomUUID?.(), locationConsent: consent.current?.checked }),
      });
      if (!response.ok) {
        const errors: Record<number, string> = {
          400: "Cod invalid sau expirat. Încearcă din nou.",
          403: "Nu ai acces la această sesiune.",
          410: "Sesiune închisă.",
          401: "Autentifică-te din nou.",
          429: "Prea multe încercări. Reîncearcă peste un minut.",
        };
        setMessage(errors[response.status] ?? "Serviciu indisponibil. Reîncearcă.");
        return;
      }
      const result = await response.json();
      if (result.status === "absent") {
        setMessage("Absență înregistrată. Consultă istoricul prezențelor.");
        setDone(true);
        return;
      }
      if (!result.checked_in_at) {
        setMessage("Prezență înregistrată manual.");
        setDone(true);
        return;
      }
      const time = new Date(result.checked_in_at).toLocaleTimeString("ro-RO", {
        timeZone: "Europe/Bucharest",
      });
      setMessage(
        (response.status === 201 ? "Prezență înregistrată" : "Prezență deja înregistrată") +
          (result.status === "late" ? " cu întârziere" : "") +
          " · " +
          time,
      );
      setDone(true);
    } catch {
      setMessage("Conexiune întreruptă. Încearcă din nou.");
    } finally {
      setPending(false);
    }
  }
  if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return <Link href="/orar">Selectează întâlnirea din orar</Link>;
  return (
    <>
      <Link href="/orar">← Înapoi la orar</Link>
      <h1>Înregistrează prezența</h1>
      <p role="status">{pending ? "Se verifică…" : message}</p>
      {!done && (
        <>
          {simulateLocation && (
            <div className={styles.location}>
              <label>
                <input type="checkbox" ref={consent} disabled={pending || scanning} autoComplete="off" />
                Permite localizarea simulată pentru această sesiune
              </label>
              <p>Simulăm verificarea apropierii de laborator fără să accesăm locația reală.
                Păstrăm doar rezultatul. Poți înregistra prezența și fără să bifezi.</p>
            </div>
          )}
          {scanning && <video muted playsInline ref={video} />}
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              setMessage("");
              setScanning(!scanning);
            }}
          >
            <ScanQrCode size={20} /> {scanning ? "Oprește camera" : "Scanează QR"}
          </Button>
          {!scanning && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void send(id, String(new FormData(event.currentTarget).get("code")));
              }}
            >
              <p>sau introdu codul de pe proiector</p>
              <label>
                Cod de 6 cifre
                <input
                  required
                  name="code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="off"
                />
              </label>
              <Button variant="secondary" disabled={pending}>
                Confirmă
              </Button>
            </form>
          )}
        </>
      )}
    </>
  );
}
export default function Page() {
  return (
    <section className={`${ui.panel} ${styles.scanner}`}>
      <Suspense>
        <SessionScanner />
      </Suspense>
    </section>
  );
}

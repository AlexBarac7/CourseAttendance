"use client";

import { useState } from "react";
import { Button } from "../components/ui/button";

export default function NetworkDiagnostic() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(code: string) {
    setBusy(true);
    setMessage("Verificare în curs…");
    const results: string[] = [];
    try {
      for (const control of [false, true]) {
        const headers = new Headers({ "Content-Type": "application/json" });
        if (control) {
          headers.set("x-vercel-forwarded-for", "192.0.2.23");
          headers.set("x-vercel-ip-country", "DE");
        }
        const response = await fetch("/api/diagnostics/network", {
          method: "POST", cache: "no-store", redirect: "error", headers, body: JSON.stringify({ code }),
        });
        if (!response.ok) {
          setMessage(response.status === 403 ? "Cod invalid sau expirat." : "Diagnostic indisponibil.");
          return;
        }
        const { environment, checks } = await response.json();
        if (!["preview", "production"].includes(environment) || Object.keys(checks).length !== 10) throw Error();
        const failed = Object.keys(checks).filter(key => checks[key] !== true);
        const status = failed.length ? "NECONFIRMAT (" + failed.join(", ") + ")" : "OK";
        results.push(environment + " · " + (control ? "control" : "referință") + " · " + status);
      }
      setMessage(results.join("\n"));
    } catch {
      setMessage("Verificare incompletă. Reîncearcă de pe aceeași conexiune.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main lang="ro" style={{ maxWidth: 620, margin: "10vh auto", padding: 24 }}>
      <h1>Verificarea sursei de rețea</h1>
      <p>Test temporar pentru proprietarul proiectului. Folosește conexiunea din România fără VPN.</p>
      <p>Două cereri verifică IP-ul și țara în memorie. Aplicația nu salvează aceste date.
        Vercel poate păstra metadatele cererilor în propriile loguri.</p>
      <form autoComplete="off" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const code = String(new FormData(form).get("code")).trim();
        form.reset();
        void run(code);
      }}>
        <label>Cod temporar <input type="password" name="code" autoComplete="off" required /></label>{" "}
        <Button type="submit" disabled={busy}>Verifică</Button>
      </form>
      <p role="status" style={{ whiteSpace: "pre-line" }}>{message}</p>
    </main>
  );
}

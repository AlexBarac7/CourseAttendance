"use client";

import { useEffect, useState } from "react";

import { localDay, registerShell, saveLab } from "../attendance/local-store";

async function prepare(meeting: string, signal: AbortSignal) {
  let device = localStorage.getItem("eprezent-device");
  if (!device) {
    device = crypto.randomUUID();
    localStorage.setItem("eprezent-device", device);
  }
  await registerShell();
  const response = await fetch(`/api/meetings/${meeting}/offline`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device }), signal,
  });
  await saveLab(response, false, signal);
}

export function OfflineAvailability({ meeting, startsAt }: { meeting: string; startsAt: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (localDay.format(new Date(startsAt)) !== localDay.format()) return;
    const controller = new AbortController();
    prepare(meeting, controller.signal).then(
      () => setStatus("Disponibil offline"),
      () => { if (!controller.signal.aborted) setStatus("Pregătirea offline a eșuat. Reîncarcă orarul."); },
    );
    return () => controller.abort();
  }, [meeting, startsAt]);
  return status ? <p role="status">{status}</p> : null;
}

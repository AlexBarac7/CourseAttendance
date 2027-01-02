"use client";

import { useEffect, useState } from "react";
import { acknowledge, pending, waitForClosure } from "./local-store";

export function SyncStatus({ refresh }: { refresh?: () => void }) {
  const [count, setCount] = useState(0);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let running = false;
    let verified = false;
    async function synchronize() {
      if (document.hidden || running || signal.aborted) return;
      running = true;
      try {
        const local = await pending();
        setCount(local.length);
        if (!navigator.onLine || (verified && !local.length)) return;
        const account = await fetch("/api/attendance/sync", { signal, cache: "no-store" });
        if (!account.ok) return;
        const { instructor } = await account.json();
        if (signal.aborted) return;
        const items = await pending(instructor);
        verified = !items.length;
        setCount(items.length);
        let blocked = false;
        for (const item of items) {
          if (item.waitingForClosure && !item.closedAt && item.expiresAt && item.expiresAt > Date.now()) {
            blocked = true;
            continue;
          }
          const result = await fetch("/api/attendance/" + item.session + "/sync", {
            method: "POST", headers: { "Content-Type": "application/json" }, signal,
            body: JSON.stringify(item),
          });
          if (result.status === 409) {
            blocked = true;
            const data = await result.json();
            if (data.error === "Wait for local closure") await waitForClosure(item);
          }
          if (!result.ok) continue;
          await acknowledge(item);
          refresh?.();
          window.dispatchEvent(new Event("attendance-synced"));
        }
        setConflict(blocked);
        const remaining = await pending(instructor);
        verified = !remaining.length;
        setCount(remaining.length);
      } catch {
        // The next connectivity event or poll retries the same operations.
      } finally {
        running = false;
      }
    }
    void synchronize();
    const timer = setInterval(synchronize, 4000);
    window.addEventListener("online", synchronize);
    document.addEventListener("visibilitychange", synchronize);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("online", synchronize);
      document.removeEventListener("visibilitychange", synchronize);
    };
  }, [refresh]);
  if (!count) return null;
  return <p role="status">{count} {count === 1 ? "modificare" : "modificări"} în așteptare.
    {conflict && " Există o altă sesiune pentru această întâlnire. Datele locale sunt păstrate."}</p>;
}

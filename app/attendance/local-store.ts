import { sessionTime } from "./local-code";

type Lab = {
  instructor: string;
  meeting: string;
  session: string;
  course: string;
  group: string;
  startsAt: string;
  key: CryptoKey;
  scope: string;
  serverTime: number;
  savedAt: number;
  roster?: { name: string; key: string }[];
  openedAt?: number;
  expiresAt?: number;
  closedAt?: number;
  online?: boolean;
};

export const localDay = new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest" });

function scope() {
  return document.cookie.split("; ").find(value => value.startsWith("offlineScope="));
}

export async function registerShell() {
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  if (!await caches.match("/offline", { cacheName: "eprezent-shell-2" })) throw new Error("Missing shell");
}

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, done: (value: T) => void) => void) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("eprezent", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("labs", { keyPath: "meeting" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("labs", mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      action(tx.objectStore("labs"), value => { result = value });
    });
  } finally {
    db.close();
  }
}

export function readLabs() {
  return transaction<Lab[]>("readonly", (store, done) => {
    const read = store.getAll();
    read.onsuccess = () => done(read.result.filter((lab: Lab) =>
      lab.scope === scope() && localDay.format(new Date(lab.startsAt)) === localDay.format()));
  });
}

export async function saveLab(response: Response, online: boolean, signal: AbortSignal) {
  const owner = scope();
  if (!owner || !response.ok) throw new Error("Missing session");
  const savedAt = Date.now();
  const data = await response.json();
  const key = await crypto.subtle.importKey("raw", Uint8Array.from(atob(data.key), c => c.charCodeAt(0)),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const lab: Lab = { ...data, key, savedAt, scope: owner, online, serverTime: new Date(data.serverTime).getTime() };
  signal.throwIfAborted();
  return transaction<Lab>("readwrite", (store, done) => {
    const read = store.get(lab.meeting);
    read.onsuccess = () => {
      const previous: Lab | undefined = read.result;
      if (signal.aborted || owner !== scope()) {
        store.transaction.abort();
        return;
      }
      if (previous?.scope === owner && previous.openedAt !== undefined) {
        if (!online || previous.session === lab.session && previous.closedAt) {
          done(previous);
          return;
        }
      }
      store.put(lab);
      done(lab);
    };
  });
}

export async function prepareActive(id: string, signal: AbortSignal) {
  await registerShell();
  const response = await fetch("/api/attendance/" + id + "/offline", { signal, cache: "no-store" });
  if (response.status === 410) {
    await closeLocal(id);
    return;
  }
  return saveLab(response, true, signal);
}

export function startLocal(meeting: string, minutes: number) {
  return transaction<Lab>("readwrite", (store, done) => {
    const read = store.get(meeting);
    read.onsuccess = () => {
      const lab: Lab | undefined = read.result;
      if (!lab || lab.scope !== scope()) return;
      const now = Date.now();
      const openedAt = sessionTime(lab, now);
      if (openedAt === null || localDay.format(new Date(lab.startsAt)) !== localDay.format()) return;
      if (lab.openedAt === undefined) {
        lab.serverTime = openedAt;
        lab.savedAt = now;
        lab.openedAt = openedAt;
        lab.expiresAt = openedAt + minutes * 60000;
        store.put(lab);
      }
      done(lab);
    }
  });
}

export async function closeLocal(id: string, time?: number) {
  await transaction<void>("readwrite", (store, done) => {
    const read = store.openCursor();
    read.onsuccess = () => {
      const cursor = read.result;
      if (!cursor) return;
      const lab: Lab = cursor.value;
      if (lab.session === id && lab.scope === scope() && !lab.closedAt) {
        lab.closedAt = time ?? sessionTime(lab, Date.now()) ?? lab.expiresAt;
        cursor.update(lab);
      }
      cursor.continue();
    }
    done(undefined);
  });
}

export type { Lab };

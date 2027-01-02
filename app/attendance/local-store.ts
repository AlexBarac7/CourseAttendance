import { reasons, statuses, type Correction, type Status } from "./correction";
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
  roster?: { name: string; key: string; status?: Status | null; corrections?: Correction[] }[];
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
  const cache = await caches.open("eprezent-shell-2");
  const previous = await cache.match("/offline");
  try {
    const page = await fetch("/offline", { cache: "no-store" });
    if (!page.ok) throw new Error("Offline screen unavailable");
    const html = await page.clone().text();
    if (previous && await previous.text() === html) return;
    const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map(match => match[1]);
    if (!assets.length) throw new Error("Missing offline assets");
    await cache.addAll([...new Set(assets)]);
    await cache.put("/offline", page);
  } catch (error) {
    // The last complete page remains usable if an update fails midway.
    if (!previous) throw error;
  }
}

type Change = Omit<Correction, "at"> & { id: string; key: string; at: number };
type Queue = Pick<Lab, "instructor" | "session" | "scope" | "openedAt" | "expiresAt" | "closedAt"> & {
  revision: string;
  waitingForClosure?: boolean;
  changes: Change[];
};

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, done: (value: T) => void, queue: IDBObjectStore) => void) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("eprezent", 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("labs")) request.result.createObjectStore("labs", { keyPath: "meeting" });
      request.result.createObjectStore("queue", { keyPath: "session" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(["labs", "queue"], mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      action(tx.objectStore("labs"), value => { result = value }, tx.objectStore("queue"));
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
      const queued = store.transaction.objectStore("queue").get(lab.session);
      queued.onsuccess = () => {
        if (signal.aborted || owner !== scope()) {
          store.transaction.abort();
          return;
        }
        if (queued.result && previous?.session === lab.session && previous.scope === owner) {
          done(previous);
          return;
        }
        store.put(lab);
        done(lab);
      };
    }
  });
}

export async function prepareActive(id: string, signal: AbortSignal) {
  await registerShell();
  const response = await fetch("/api/attendance/" + id + "/offline", { signal, cache: "no-store" });
  if (response.status === 410) {
    await closeLocal(id, undefined, true);
    return;
  }
  return saveLab(response, true, signal);
}

export function startLocal(meeting: string, minutes: number) {
  return transaction<Lab>("readwrite", (store, done, queue) => {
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
        enqueue(queue, lab);
        store.put(lab);
      }
      done(lab);
    }
  });
}

export async function closeLocal(id: string, time?: number, confirmed = false) {
  await transaction<void>("readwrite", (store, done) => {
    const read = store.openCursor();
    read.onsuccess = () => {
      const cursor = read.result;
      if (!cursor) return;
      const lab: Lab = cursor.value;
      if (lab.session === id && lab.scope === scope() && !lab.closedAt) {
        lab.closedAt = time ?? sessionTime(lab, Date.now()) ?? lab.expiresAt;
        if (!confirmed) enqueue(store.transaction.objectStore("queue"), lab);
        cursor.update(lab);
      }
      cursor.continue();
    }
    done(undefined);
  });
}

function enqueue(queue: IDBObjectStore, lab: Lab, change?: Change) {
  const request = queue.get(lab.session);
  request.onsuccess = () => {
    const { instructor, session, scope, openedAt, expiresAt, closedAt } = lab;
    const changes = request.result?.changes ?? [];
    if (change) changes.push(change);
    queue.put({ instructor, session, scope, openedAt, expiresAt, closedAt, changes,
      waitingForClosure: request.result?.waitingForClosure, revision: crypto.randomUUID() });
  };
}

export async function saveCorrection(lab: Lab, key: string, data: FormData) {
  const status = String(data.get("status")) as Status;
  const reason = String(data.get("reason")) as Correction["reason"];
  const note = String(data.get("note")).trim();
  if (!Object.hasOwn(reasons, reason) || !Object.hasOwn(statuses, status) || (reason === "other" && !note)) throw new Error();
  await transaction<void>("readwrite", (store, done, queue) => {
    const read = store.get(lab.meeting);
    read.onsuccess = () => {
      const current: Lab | undefined = read.result;
      const member = current?.roster?.find(p => p.key === key);
      const at = current && sessionTime(current, Date.now());
      if (!current || !member || current.scope !== scope() || current.session !== lab.session ||
          !current.openedAt || !at || member.status === status) {
        store.transaction.abort();
        return;
      }
      const previous = member.status ?? (current.closedAt || at >= current.expiresAt! ? "absent" : "unregistered");
      if (previous === status) {
        store.transaction.abort();
        return;
      }
      const correction = { previous, status, reason, note, at: new Date(at).toISOString() } as Correction;
      member.status = status;
      member.corrections = [...(member.corrections ?? []), correction];
      store.put(current);
      enqueue(queue, current, { ...correction, at, id: crypto.randomUUID(), key });
      done(undefined);
    };
  });
}

export async function pending(instructor?: string) {
  return transaction<Queue[]>("readonly", (_, done, queue) => {
    const read = queue.getAll();
    read.onsuccess = () => done(read.result.filter((item: Queue) =>
      instructor ? item.instructor === instructor : item.scope === scope()));
  });
}

export async function waitForClosure(item: Queue) {
  await transaction<void>("readwrite", (_, done, queue) => {
    const read = queue.get(item.session);
    read.onsuccess = () => {
      if (read.result?.revision === item.revision) queue.put({ ...item, waitingForClosure: true });
      done(undefined);
    };
  });
}

export async function acknowledge(item: Queue) {
  await transaction<void>("readwrite", (_, done, queue) => {
    const read = queue.get(item.session);
    read.onsuccess = () => {
      if (read.result?.revision === item.revision) queue.delete(item.session);
      done(undefined);
    };
  });
}

export type { Lab };

/**
 * Runs work that reads or changes the shared sign-in tokens in one tab at a time.
 *
 * Web Locks where the browser has them: exclusive, and freed by the browser when the tab closes, reloads or crashes.
 * Otherwise a lease in IndexedDB, taken in one read-write transaction (those run one at a time across tabs, unlike a
 * read and a write of localStorage). A closed tab's lease runs out after LEASE_MS. Without either, nothing runs:
 * renewing a session that another tab may be renewing can end it.
 */

const NAME = "sendlo-session";
/** Longer than a lease lasts, so that a closed tab's lease never makes the next tab give up. */
const WAIT_LIMIT_MS = 45_000;
/** Longer than any work done here (refresh.ts limits its one request). */
const LEASE_MS = 30_000;
const LEASE_POLL_MS = 100;
/** Kept after the work, once its result was handed over. A precaution: nothing promises that what was put in localStorage
 * reaches another tab's process before the lock does. */
const SETTLE_MS = 100;

/** The work didn't run, and won't. */
export class TabLockError extends Error {}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function withTabLock<T>(work: () => T | Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const waiting = new AbortController();
    const giveUp = () => {
      waiting.abort();
      reject(new TabLockError("Another tab is still busy"));
    };
    const timer = setTimeout(giveUp, WAIT_LIMIT_MS);
    const run = async () => {
      if (waiting.signal.aborted) return;
      clearTimeout(timer);
      try {
        resolve(await work());
      } catch (error) {
        reject(error);
      }
      await wait(SETTLE_MS);
    };
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    const done = locks ? locks.request(NAME, { signal: waiting.signal }, run) : withLease(run, waiting.signal);
    done.catch(() => {
      clearTimeout(timer);
      giveUp(); // no effect when the work already ran
    });
  });
}

type Lease = { id: string; until: number };

async function withLease(run: () => Promise<void>, signal: AbortSignal): Promise<void> {
  const db = await openLeases();
  const id = `${Date.now()}-${Math.random()}`;
  try {
    // One dated further ahead than a lease can last comes from a clock that was changed since.
    const isFree = (held?: Lease) => !held || held.until <= Date.now() || held.until > Date.now() + LEASE_MS;
    while (!(await changeLease(db, (held) => (isFree(held) ? { id, until: Date.now() + LEASE_MS } : undefined)))) {
      if (signal.aborted) return;
      await wait(LEASE_POLL_MS);
    }
    try {
      await run();
    } finally {
      await changeLease(db, (held) => (held?.id === id ? null : undefined));
    }
  } finally {
    db.close();
  }
}

function openLeases(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") throw new TabLockError("This browser can't coordinate its tabs");
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("lease");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** One atomic step: `change` gets the lease and returns the new one, null to remove it or undefined to leave it. */
function changeLease(db: IDBDatabase, change: (held?: Lease) => Lease | null | undefined): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("lease", "readwrite");
    const store = transaction.objectStore("lease");
    const read = store.get(NAME) as IDBRequest<Lease | undefined>;
    let changed = false;
    read.onsuccess = () => {
      const next = change(read.result);
      changed = next !== undefined;
      if (next === null) store.delete(NAME);
      else if (next) store.put(next, NAME);
    };
    transaction.oncomplete = () => resolve(changed);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

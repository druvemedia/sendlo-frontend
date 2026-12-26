/** jsdom has no Web Locks. An exclusive queue per name, shared by everything in the test file, as a browser's is by its
 * tabs. Real browsers: e2e/refresh-tabs.spec.ts. */
export function installWebLocks(): void {
  const queues = new Map<string, Promise<unknown>>();
  const request = (name: string, { signal }: { signal?: AbortSignal }, work: () => Promise<unknown>) => {
    const turn = (queues.get(name) ?? Promise.resolve()).then(() => {
      signal?.throwIfAborted();
      return work();
    });
    queues.set(name, turn.catch(() => {}));
    return turn;
  };
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
}

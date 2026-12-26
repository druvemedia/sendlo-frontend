import { forgetRefreshToken, isSameSession, refreshTokenState } from "@/lib/refreshMark";
import { withTabLock, TabLockError } from "@/lib/tabLock";
import { REFRESH_KEY, tokenStorage } from "@/lib/tokenStorage";
import { useAuthStore } from "@/store/authStore";
import type { TokenResponse } from "@/types/auth";

/**
 * The tokens this tab holds and the ones the browser's tabs share. A tab only changes or removes tokens of the session
 * it is signed in to itself: another tab may have signed in to another account since.
 */

/** `token` names the session. `renewed`: it is the newest one. `asking`: whoever has a newer one, send it. */
type Message = { token: string; about: "renewed" | "ended" | "asking" };

let channel: BroadcastChannel | null = null;

function openChannel(): BroadcastChannel | null {
  if (!channel && typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel("sendlo-session");
  return channel;
}

/** For copies of this tab (a duplicated tab): a session that isn't remembered has no storage they share. */
export function tellCopies(token: string, about: Message["about"]): void {
  openChannel()?.postMessage({ token, about } satisfies Message);
}

/** For a copy that missed a renewal, such as a tab duplicated just then. False when no tab that is still open answers. */
export async function askCopies(token: string): Promise<boolean> {
  tellCopies(token, "asking");
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stored = tokenStorage.read(); // put there by watchOtherTabs
    if (!stored) return false;
    if (refreshTokenState(stored, false) !== "stale") return true;
  }
  return false;
}

/**
 * Brings this tab in line with the stored tokens: takes a newer one of its own session, or signs out here (only here)
 * when they are gone or belong to another session. True when it signed out.
 */
export function followStorage(): boolean {
  const { refreshToken: own, status, clear } = useAuthStore.getState();
  if (!own) return false;
  const stored = tokenStorage.read();
  if (!stored || !isSameSession(stored, own)) {
    clear();
    return true;
  }
  // Another tab settled what this one was unsure about.
  if (stored !== own) useAuthStore.setState(status === "authenticated" ? { refreshToken: stored, interrupted: false } : { refreshToken: stored });
  return false;
}

/** Saves the tokens of a new sign-in, replacing whatever session was there. `beforeSaving` runs in the same step. */
export async function startSession(tokens: TokenResponse, remember: boolean, beforeSaving: () => void): Promise<void> {
  const save = () => {
    const previous = tokenStorage.read();
    if (previous && tokenStorage.isShared()) forgetRefreshToken(previous); // else a copy of this tab may still hold it
    forgetRefreshToken(tokens.refresh_token);
    beforeSaving();
    tokenStorage.write(tokens.refresh_token, remember);
    useAuthStore.getState().startSession(tokens);
  };
  try {
    // Waits for a refresh in another tab, which would otherwise save the previous session's token over this one.
    await withTabLock(save);
  } catch (error) {
    if (!(error instanceof TabLockError)) throw error;
    // Losing a sign-in that succeeded is worse: that refresh checks that its session is still there before it saves.
    save();
  }
}

/** Signs out in this browser. Calling the backend is up to the caller. */
export function endSession(): void {
  const { refreshToken: own, clear } = useAuthStore.getState();
  const shared = tokenStorage.isShared(); // before its token is removed
  clear();
  if (!own) return;
  const remove = () => {
    const stored = tokenStorage.read();
    if (stored && isSameSession(stored, own)) tokenStorage.clear();
    if (shared) forgetRefreshToken(own);
  };
  tellCopies(own, "ended");
  remove(); // at once: signing out doesn't wait for another tab's request
  void withTabLock(remove).catch(() => {}); // and again, should one have been saving a new token just then
}

/** Follows what other tabs do. Returns how to stop. */
export function watchOtherTabs(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === REFRESH_KEY || event.key === null) followStorage();
  };
  // A tab in the background or restored with the Back button may have missed the event.
  const onVisible = () => {
    if (document.visibilityState === "visible") followStorage();
  };
  const onMessage = ({ data }: MessageEvent<Message>) => {
    const { refreshToken: own, clear } = useAuthStore.getState();
    if (!own || tokenStorage.isShared() || !isSameSession(data.token, own)) return;
    if (data.about === "ended") {
      tokenStorage.clear();
      clear();
    } else if (data.about === "asking") {
      if (own !== data.token && refreshTokenState(own, false) !== "stale") tellCopies(own, "renewed");
    } else {
      tokenStorage.replace(data.token);
      followStorage();
    }
  };
  const copies = openChannel();
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", onVisible);
  copies?.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", onVisible);
    copies?.removeEventListener("message", onMessage);
  };
}

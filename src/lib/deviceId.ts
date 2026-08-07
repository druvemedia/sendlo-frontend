const KEY = "sendlo_device_id";

/** A stable per-install identifier so returning logins on this device/browser show up as one
 * recognizable row on the "your devices" screen instead of a fresh-looking one every time. */
export function getDeviceId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

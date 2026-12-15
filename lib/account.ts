import { getStatus, setQueueOwner, offlineRequest } from "./offline";
export type Account = { id: string; username?: string };
let current = "";
export function setAccount(user: Account | null) {
  current = user?.id ?? "";
  setQueueOwner(user, !getStatus().offline);
}
export function accountHeaders() {
  return { "Content-Type": "application/json", "X-Chronos-Account": current };
}
export async function call<T = void>(
  action: string,
  payload: object = {},
): Promise<T> {
  const r = await offlineRequest(current,action,payload);
  if (r.ok && action === "download")
    return new Uint8Array(await r.arrayBuffer()) as T;
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    if (
      r.status === 401 &&
      !["login", "signup", "recover", "deleteAccount"].includes(action)
    )
      window.dispatchEvent(new Event("chronos-expired"));
    throw Error(
      data?.error ||
        "The server could not complete this request. Please try again.",
    );
  }
  return data as T;
}
export async function signOut() {
  await call("logout");
  setAccount(null);
  window.dispatchEvent(new Event("chronos-logout"));
}
export async function toBase64(bytes: Uint8Array) {
  const blob = new Blob([new Uint8Array(bytes)]);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const encoder = new TextEncoder();
async function derive(pass, salt) {
  const raw = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(data, pass) {
  if (pass.length < 12)
    throw Error("Use a passphrase of at least 12 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await derive(pass, salt),
      data,
    ),
  );
  const out = new Uint8Array(4 + salt.length + iv.length + bytes.length);
  out.set([67, 72, 82, 1]);
  out.set(salt, 4);
  out.set(iv, 20);
  out.set(bytes, 32);
  return out;
}
export async function unseal(bytes, pass) {
  if (
    bytes.length < 48 ||
    bytes[0] !== 67 ||
    bytes[1] !== 72 ||
    bytes[2] !== 82 ||
    bytes[3] !== 1
  )
    throw Error("This file has an unsupported encryption format.");
  try {
    return await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(20, 32) },
      await derive(pass, bytes.slice(4, 20)),
      bytes.slice(32),
    );
  } catch {
    throw Error("Unable to unlock. Check the passphrase and file integrity.");
  }
}

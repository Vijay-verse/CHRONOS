import { useState, useEffect, useCallback, useRef } from "react";
import {
  LockKeyhole,
  Eye,
  UnlockKeyhole,
  Download,
  Trash2,
  Upload,
} from "lucide-react";
import Modal from "./Modal";
import { call, toBase64 } from "@/lib/account";
import { client, db, message } from "@/lib/cloud";
import { download } from "@/lib/model";
import { seal, unseal } from "@/lib/crypto.mjs";
type FileRow = { id: string; label: string; folder: string; bytes: number };
type Preview = { label: string; image?: string; text?: string };
function previewBytes(label: string, bytes: ArrayBuffer): Preview {
  const start = Array.from(new Uint8Array(bytes).slice(0, 12))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  const type = start.startsWith("89504e470d0a1a0a")
    ? "image/png"
    : start.startsWith("ffd8ff")
      ? "image/jpeg"
      : /^52494646........57454250/.test(start)
        ? "image/webp"
        : null;
  if (type)
    return { label, image: URL.createObjectURL(new Blob([bytes], { type })) };
  if (bytes.byteLength <= 256 * 1024) {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (!text.includes(String.fromCharCode(0))) return { label, text };
    } catch {}
  }
  throw Error(
    "Preview supports JPEG, PNG, WebP and small UTF-8 text files. Use Download for other formats.",
  );
}
export default function Vault({
  owner,
  demo,
}: {
  owner: string;
  demo: boolean;
}) {
  const [pass, setPass] = useState(""),
    [unlock, setUnlock] = useState(false),
    [files, setFiles] = useState<FileRow[]>([]),
    [q, setQ] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [folder, setFolder] = useState(""),
    [label, setLabel] = useState(""),
    [del, setDel] = useState(""),
    [more, setMore] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  useEffect(
    () => () => {
      if (preview?.image) URL.revokeObjectURL(preview.image);
    },
    [preview],
  );
  const mem = useRef(new Map<string, Uint8Array<ArrayBuffer>>());
  const input = useRef<HTMLInputElement>(null);
  const lock = useCallback(() => {
    generation.current += 1;
    setPreview(null);
    setPass("");
    setUnlock(false);
    setDel("");
    setNote("");
  }, []);
  useEffect(() => {
    if (!unlock) return;
    let timeout: ReturnType<typeof setTimeout>;
    const touch = () => {
      clearTimeout(timeout);
      timeout = setTimeout(lock, 300000);
    };
    touch();
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [unlock, lock]);
  const read = useCallback(
    async (offset = 0) => {
      if (demo) return;
      if (!db) {
        const data = await call<FileRow[]>("files", { offset });
        setFiles((old) => (offset ? [...old, ...data] : data));
        setMore(data.length === 50);
        return;
      }
      const { data, error } = await client()
        .from("vault_files")
        .select("id,label,folder,bytes")
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 49);
      if (error) throw error;
      setFiles((old) => (offset ? [...old, ...data] : data));
      setMore(data.length === 50);
    },
    [demo],
  );
  useEffect(() => {
    if (unlock) read().catch((e) => setNote(message(e)));
  }, [unlock, read]);
  async function work(fn: () => Promise<void>) {
    setNote("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setNote(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload() {
    const file = input.current?.files?.[0];
    if (!file) return;
    if (
      !file.size ||
      file.size > (db ? 14 * 1024 * 1024 : 3 * 1024 * 1024 - 4096)
    )
      throw Error(
        "Choose a nonempty file smaller than " + (db ? 14 : 3) + " MiB.",
      );
    const bytes = await seal(await file.arrayBuffer(), pass);
    const id = crypto.randomUUID(),
      row = {
        id,
        label: label.trim() || file.name.slice(0, 160),
        folder: folder.trim(),
        bytes: bytes.length,
      };
    if (demo) {
      mem.current.set(id, bytes);
      setFiles((v) => [row, ...v]);
    } else if (!db) {
      await call("upload", {
        label: row.label,
        folder: row.folder,
        payload: await toBase64(bytes),
      });
      await read();
    } else {
      const path = owner + "/" + id,
        bucket = client().storage.from("chronos-vault");
      const { error } = await bucket.upload(path, bytes, {
        contentType: "application/octet-stream",
        upsert: false,
      });
      if (error) throw error;
      const meta = await client().from("vault_files").insert(row);
      if (meta.error) {
        await bucket.remove([path]);
        throw meta.error;
      }
      await read();
    }
    if (input.current) input.current.value = "";
    setLabel("");
    setNote("File encrypted and saved.");
  }
  async function retrieve(f: FileRow, encrypted: boolean, show = false) {
    const id = generation.current;
    let data = mem.current.get(f.id);
    if (!demo && !db)
      data = await call<Uint8Array<ArrayBuffer>>("download", { id: f.id });
    else if (!demo) {
      const r = await client()
        .storage.from("chronos-vault")
        .download(owner + "/" + f.id);
      if (r.error) throw r.error;
      data = new Uint8Array(await r.data.arrayBuffer());
    }
    if (!data) throw Error("File unavailable.");
    if (id !== generation.current) return;
    if (encrypted) {
      download(f.label + ".chr", new Blob([data]));
      return;
    }
    const plain = await unseal(data, pass);
    if (id !== generation.current) return;
    if (show) setPreview(previewBytes(f.label, plain));
    else download(f.label, new Blob([plain]));
  }
  async function remove(f: FileRow) {
    if (demo) mem.current.delete(f.id);
    else if (!db) await call("deleteFile", { id: f.id });
    else {
      const { error } = await client()
        .storage.from("chronos-vault")
        .remove([owner + "/" + f.id]);
      if (error) throw error;
      const meta = await client().from("vault_files").delete().eq("id", f.id);
      if (meta.error) throw meta.error;
    }
    setFiles((v) => v.filter((x) => x.id !== f.id));
    setDel("");
  }
  return (
    <section className="panel vault">
      <div className="panel-title">
        <h2>
          <LockKeyhole size={19} /> Private vault
        </h2>
        {unlock && <button onClick={lock}>Lock vault</button>}
      </div>
      <div className="pad form-stack">
        {!unlock ? (
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              setUnlock(true);
            }}
          >
            <p>
              File contents are encrypted on your device. Use the same
              passphrase when you return. A lost passphrase makes those files
              unrecoverable.
            </p>
            <label>
              Vault passphrase
              <input
                type="password"
                minLength={12}
                required
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="off"
              />
            </label>
            <button className="gold-button">
              <UnlockKeyhole size={15} />
              Open vault
            </button>
          </form>
        ) : (
          <>
            <small>
              Locks after five minutes of inactivity. File labels and folder
              names are visible to the storage provider. Vault contents are
              excluded from Oracle.
            </small>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                work(upload);
              }}
            >
              <div className="form-pair">
                <label>
                  Display name
                  <input
                    placeholder="Defaults to file name"
                    maxLength={160}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </label>
                <label>
                  Folder
                  <input
                    placeholder="Optional"
                    maxLength={120}
                    value={folder}
                    onChange={(e) => setFolder(e.target.value)}
                  />
                </label>
              </div>
              <label>
                File · under {db ? 14 : 3} MiB
                <input type="file" ref={input} required />
              </label>
              <button className="gold-button" disabled={busy}>
                <Upload size={14} />
                Encrypt and upload
              </button>
            </form>
            <div className="field-line">
              <h3>Files</h3>
              <small>
                {(files.reduce((s, f) => s + f.bytes, 0) / 1024).toFixed(1)} KiB
                shown
              </small>
            </div>
            <input
              aria-label="Search loaded files"
              placeholder="Filter loaded files by name or folder"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {files
              .filter((f) =>
                (f.label + " " + f.folder)
                  .toLowerCase()
                  .includes(q.toLowerCase()),
              )
              .map((f) => (
                <div className="edge-row" key={f.id}>
                  <span>
                    <strong>{f.label}</strong>
                    <small>{f.folder || "Root folder"}</small>
                  </span>
                  <button
                    type="button"
                    className="icon"
                    title="Preview"
                    aria-label={"Preview " + f.label}
                    disabled={busy}
                    onClick={() => work(() => retrieve(f, false, true))}
                  >
                    <Eye size={16} />
                  </button>
                  <button
                    disabled={busy}
                    className="icon"
                    aria-label={"Download " + f.label}
                    onClick={() => work(() => retrieve(f, false))}
                  >
                    <Download size={16} />
                  </button>
                  <button
                    disabled={busy}
                    className="quiet"
                    onClick={() => work(() => retrieve(f, true))}
                  >
                    Ciphertext
                  </button>
                  <button
                    className="icon"
                    aria-label={"Delete " + f.label}
                    onClick={() => setDel(f.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                  {del === f.id && (
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => work(() => remove(f))}
                    >
                      Confirm delete
                    </button>
                  )}
                </div>
              ))}
            {!files.length && <p className="muted">Your vault is empty.</p>}
            {preview && (
              <Modal
                title={preview.label}
                onClose={() => setPreview(null)}
                wide
              >
                <div className="file-preview">
                  {preview.image ? (
                    // The blob URL exists only in this browser while the preview is open.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview.image} alt={preview.label} />
                  ) : (
                    <pre>{preview.text}</pre>
                  )}
                </div>
              </Modal>
            )}
            <details className="file-recovery">
              <summary>Recover a .chr backup</summary>
              <p>
                Use the original Vault passphrase to decrypt a ciphertext backup
                on this device. The file will download without being uploaded.
              </p>
              <input
                aria-label="Encrypted backup file"
                disabled={busy}
                type="file"
                accept=".chr"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!file) return;
                  const id = generation.current;
                  work(async () => {
                    if (file.size > 15 * 1024 * 1024)
                      throw Error("This backup exceeds the file size limit.");
                    const plain = await unseal(
                      new Uint8Array(await file.arrayBuffer()),
                      pass,
                    );
                    if (id === generation.current)
                      download(
                        file.name.replace(/\.chr$/i, "") || "recovered-file",
                        new Blob([plain]),
                      );
                  });
                }}
              />
            </details>
            {more && (
              <button
                onClick={() => work(() => read(files.length))}
                className="ghost-button"
              >
                Load more files
              </button>
            )}
          </>
        )}
        {note && (
          <p role="status" className="notice">
            {note}
          </p>
        )}
      </div>
    </section>
  );
}

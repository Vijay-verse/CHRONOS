import { call } from "./account";
import { download, type Entity } from "./model";
import { ids, photo, media, type Look } from "./studio";
import { zipSync, strToU8 } from "fflate";
async function table<T>(table: string) {
  const rows: T[] = [];
  for (;;) {
    const batch = await call<T[]>("export", { table, offset: rows.length });
    rows.push(...batch);
    if (batch.length < 40) return rows;
  }
}
export async function downloadCollection(
  report: (s: string) => void,
  includeMedia = false,
) {
  report("Collecting entries…");
  const entities = await table<Entity>("entities");
  const preferences = await call<{ appearance?: Look }>("profile");
  const data = {
    format: "chronos/1",
    exported_at: new Date().toISOString(),
    entities,
    preferences,
    relationships: await table("relationships"),
    versions: await table("versions"),
    vault_manifest: await table("vault_files"),
  };
  const files: Record<string, Uint8Array> = {
    "chronos-backup.json": strToU8(JSON.stringify(data, null, 2)),
  };
  const pictures = new Set(entities.flatMap(ids));
  if (preferences.appearance?.photo) pictures.add(preferences.appearance.photo);
  let index = 0;
  for (const id of pictures) {
    report("Collecting photo " + ++index + " of " + pictures.size + "…");
    const res = await fetch(photo(id), { cache: "no-store" });
    if (!res.ok)
      throw Error("A photo could not be downloaded. Please try again.");
    files["photos/" + id + ".jpg"] = new Uint8Array(await res.arrayBuffer());
  }
  if (includeMedia) {
    const clips = new Map(
      entities
        .filter((e) => e.details.Media)
        .map((e) => [e.details.Media, e.details.File]),
    );
    index = 0;
    for (const [id, name] of clips) {
      if (!/^[a-f0-9-]{36}$/.test(id)) continue;
      report("Collecting media " + ++index + " of " + clips.size + "…");
      const res = await fetch(media(id), { cache: "no-store" });
      if (!res.ok)
        throw Error("A clip could not be downloaded. Please try again.");
      const ext =
        name?.match(/\.(mp3|m4a|ogg|wav|webm|mov|mp4|oga|ogv)$/i)?.[1] || "bin";
      files["media/" + id + "." + ext] = new Uint8Array(
        await res.arrayBuffer(),
      );
    }
  }
  files["README.txt"] = strToU8(
    "Private collection. Keep this ZIP secure. The JSON contains your entries. Photos correspond to the Pictures field. " +
      (includeMedia
        ? "Audio and video correspond to the Media field. "
        : "Download audio and videos separately. ") +
      "Classic restore imports records and relationships. Reattach the files manually when moving to a new account. The Vault manifest lists encrypted files. Export those separately from the Vault.",
  );
  report("Packing files…");
  const packed = zipSync(files, { level: 0 });
  download(
    "Chronos-" + new Date().toISOString().slice(0, 10) + ".zip",
    new Blob([new Uint8Array(packed)], { type: "application/zip" }),
  );
}

import { put, del, head, get } from "@vercel/blob";
import { randomUUID } from "node:crypto";
if (!process.env.BLOB_READ_WRITE_TOKEN)
  throw Error("Set the private test store binding first.");
const path = "chronos/test/" + randomUUID() + ".bin";
const config = {
  access: "private",
  addRandomSuffix: false,
  cacheControlMaxAge: 60,
  contentType: "application/octet-stream",
};
const file = await put(path, Buffer.from("Chronos storage check"), config);
try {
  const response = await get(path, { access: "private", useCache: false });
  const metadata = await head(path);
  const { etag } = response.blob;
  const format = (v) =>
    typeof v === "string"
      ? [v.length, v.startsWith('"'), v.startsWith("W/")]
      : [typeof v];
  console.log(
    "Storage version check",
    JSON.stringify({
      put: format(file.etag),
      get: format(etag),
      head: format(metadata.etag),
      consistent: file.etag === etag,
      headMatches: file.etag === metadata.etag,
    }),
  );
  await new Response(response.stream).arrayBuffer();
  const updated = await put(
    path,
    Buffer.from("Updated Chronos storage check"),
    { ...config, ifMatch: metadata.etag, allowOverwrite: true },
  );
  console.log("Conditional update accepted", updated.etag !== metadata.etag);
  let failed = false;
  try {
    await put(path, Buffer.from("stale"), {
      ...config,
      ifMatch: metadata.etag,
      allowOverwrite: true,
    });
  } catch {
    failed = true;
  }
  if (!failed) throw Error("Stale writes are not blocked");
  console.log("Stale writes correctly blocked");
} finally {
  await del(path);
}

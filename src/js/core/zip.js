// Reading of a ZIP file (the import of word sets). No libraries: the browser unpacks with DecompressionStream.
// Only what is needed: files that are stored (0) or deflated (8); no passwords, no ZIP64.
// readZip(buffer, { maxEntries, maxBytes }) -> [{ name, bytes }]  (name: path inside the archive, with "/")
// Folders, hidden files and "__MACOSX" are skipped. An archive that cannot be read throws an Error.

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(buffer, { maxEntries = 1000, maxBytes = 8 * 1024 * 1024 } = {}) {
  const view = new DataView(buffer);
  const data = new Uint8Array(buffer);
  // The end record is in the last 64 KB
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 22 - 65535); i--) {
    if (u32(view, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("not a zip");
  const count = u16(view, end + 10);
  let pos = u32(view, end + 16);
  if (count > maxEntries * 4) throw new Error("too many files");
  const decoder = new TextDecoder("utf-8");
  const out = [];
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (u32(view, pos) !== 0x02014b50) throw new Error("bad directory");
    const flags = u16(view, pos + 8);
    const method = u16(view, pos + 10);
    const compressed = u32(view, pos + 20);
    const size = u32(view, pos + 24);
    const nameLen = u16(view, pos + 28);
    const extraLen = u16(view, pos + 30);
    const commentLen = u16(view, pos + 32);
    const local = u32(view, pos + 42);
    const name = decoder.decode(data.subarray(pos + 46, pos + 46 + nameLen)).replace(/\\/g, "/");
    pos += 46 + nameLen + extraLen + commentLen;
    const parts = name.split("/");
    const hidden = parts.some((p) => p.startsWith(".") || p === "__MACOSX");
    if (name.endsWith("/") || hidden || (flags & 1)) continue;
    if (out.length >= maxEntries) throw new Error("too many files");
    if (u32(view, local) !== 0x04034b50) throw new Error("bad file header");
    const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
    const raw = data.subarray(start, start + compressed);
    if (size > maxBytes || (total += size) > maxBytes * 4) throw new Error("too large");
    if (method === 0) out.push({ name, bytes: raw.slice() });
    else if (method === 8) out.push({ name, bytes: await inflate(raw) });
  }
  return out;
}
